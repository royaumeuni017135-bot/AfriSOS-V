// AfriSOS Test Push Notification Endpoint - Resilient Vercel Serverless Function
export const config = {
  maxDuration: 15,
};

const SUPER_FOUNDER_EMAIL = (process.env.SUPER_FOUNDER_EMAIL || process.env.FOUNDER_EMAIL || "jhs.kmj7@gmail.com").toLowerCase().trim();

function sendResponse(res: any, statusCode: number, data: any) {
  try {
    if (res.headersSent) return;
    if (typeof res.setHeader === 'function') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
    if (typeof res.status === 'function') {
      res.status(statusCode);
      if (typeof res.json === 'function') {
        res.json(data);
        return;
      }
    } else {
      res.statusCode = statusCode;
    }
    res.end(JSON.stringify(data));
  } catch (err) {
    console.error('[Test Push] Response delivery error:', err);
  }
}

export default async function handler(req: any, res: any) {
  // CORS Preflight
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
    sendResponse(res, 405, {
      success: false,
      error: 'METHOD_NOT_ALLOWED',
      message: 'Seul POST est autorisé.'
    });
    return;
  }

  try {
    // 1. Parse body safely
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    body = body || {};

    // 2. Extract Auth and Email
    const authHeader = req.headers?.authorization || req.headers?.Authorization;
    let token: string | undefined;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    }

    let userEmail: string | undefined = body?.userEmail?.toLowerCase?.()?.trim?.();
    let userId: string = 'guest_user';

    if (token) {
      if (token.startsWith('dev_token_') || token.startsWith('guest_')) {
        userId = token.replace(/^dev_token_/, '').replace(/^guest_/, 'guest_') || 'guest_user';
      } else {
        // Decode JWT payload
        const parts = token.split('.');
        if (parts.length === 3) {
          try {
            const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
            userId = payload.user_id || payload.sub || userId;
            if (payload.email) {
              userEmail = payload.email.toLowerCase().trim();
            }
          } catch {
            // ignore
          }
        }
      }
    }

    // 3. Founder Authorization Check
    const isFounder = Boolean(userEmail && userEmail === SUPER_FOUNDER_EMAIL);
    if (!isFounder) {
      sendResponse(res, 403, {
        success: false,
        error: 'FORBIDDEN',
        message: "Accès restreint au compte Fondateur / Administrateur."
      });
      return;
    }

    // 4. Collect Subscriptions (direct from request + Firestore)
    const subscriptions: Array<{
      endpoint: string;
      keys: { p256dh: string; auth: string };
    }> = [];

    // From request body
    if (body?.subscription?.endpoint && body?.subscription?.keys?.p256dh && body?.subscription?.keys?.auth) {
      subscriptions.push({
        endpoint: body.subscription.endpoint,
        keys: {
          p256dh: body.subscription.keys.p256dh,
          auth: body.subscription.keys.auth,
        }
      });
    }

    // From Firestore
    if (userId && userId !== 'guest_user') {
      try {
        const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
        const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
        const fsUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${userId}/push_tokens?key=${apiKey}`;
        const fsHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token && !token.startsWith('dev_token_') && !token.startsWith('guest_')) {
          fsHeaders['Authorization'] = `Bearer ${token}`;
        }

        const fsRes = await fetch(fsUrl, { headers: fsHeaders });
        if (fsRes.ok) {
          const fsData = await fsRes.json();
          if (fsData.documents && Array.isArray(fsData.documents)) {
            for (const doc of fsData.documents) {
              const fields = doc.fields || {};
              const ep = fields.endpoint?.stringValue;
              const p256 = fields.keys?.mapValue?.fields?.p256dh?.stringValue;
              const au = fields.keys?.mapValue?.fields?.auth?.stringValue;
              const active = fields.active?.booleanValue ?? true;

              if (ep && p256 && au && active !== false) {
                if (!subscriptions.some(s => s.endpoint === ep)) {
                  subscriptions.push({
                    endpoint: ep,
                    keys: { p256dh: p256, auth: au }
                  });
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn('[Test Push] Firestore lookup notice:', err);
      }
    }

    if (subscriptions.length === 0) {
      sendResponse(res, 404, {
        success: false,
        error: 'NO_SUBSCRIPTION',
        message: "Aucun abonnement push trouvé sur cet appareil. Veuillez d'abord cliquer sur 'Activer les notifications'.",
      });
      return;
    }

    // 5. Dynamic import of web-push
    let webpush: any;
    try {
      const wpModule = await import('web-push');
      webpush = wpModule.default || wpModule;
    } catch (wpErr: any) {
      console.error('[Test Push] Failed to load web-push module:', wpErr);
      sendResponse(res, 500, {
        success: false,
        error: 'MODULE_LOAD_ERROR',
        message: "Impossible de charger le moteur Web Push sur le serveur.",
      });
      return;
    }

    const vapidConfig = {
      publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
      privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
      subject: (process.env.VAPID_SUBJECT || 'mailto:security@afrisos.org').trim()
    };

    if (!vapidConfig.publicKey || !vapidConfig.privateKey) {
      sendResponse(res, 400, {
        success: false,
        error: 'VAPID_NOT_CONFIGURED',
        message: "Les clés VAPID ne sont pas configurées sur le serveur."
      });
      return;
    }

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

    let sentCount = 0;
    for (const sub of subscriptions) {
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
      } catch (sendErr: any) {
        console.warn('[Test Push] FCM / Push Gateway returned:', sendErr?.statusCode || sendErr?.message);
      }
    }

    if (sentCount > 0) {
      sendResponse(res, 200, {
        success: true,
        sentCount,
        totalDevices: subscriptions.length,
        message: "Notification système envoyée avec succès.",
      });
    } else {
      sendResponse(res, 502, {
        success: false,
        error: 'PUSH_SEND_FAILED',
        message: "La passerelle de notification n'a pas pu joindre votre appareil (abonnement expiré ou passerelle indisponible).",
      });
    }
  } catch (err: any) {
    console.error('[Test Push Handler Critical Error]:', err?.message || err);
    sendResponse(res, 500, {
      success: false,
      error: 'SERVER_ERROR',
      message: "Erreur interne lors de l'exécution de la notification test.",
    });
  }
}

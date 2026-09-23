import { 
  authenticateRequest, 
  saveUserPushTokenToFirestore, 
  PushSubscriptionPayload,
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
    const authUser = await authenticateRequest(req);
    if (!authUser || !authUser.uid) {
      sendJsonResponse(res, 401, {
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Authentification requise pour enregistrer un abonnement push.' 
      });
      return;
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    const { subscription, userAgent } = body || {};
    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      sendJsonResponse(res, 400, {
        success: false,
        error: 'INVALID_PAYLOAD',
        message: 'Format de subscription Web Push incomplet ou invalide.' 
      });
      return;
    }

    const newSub: PushSubscriptionPayload = {
      endpoint: subscription.endpoint,
      expirationTime: subscription.expirationTime || null,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      userAgent: userAgent || req.headers?.['user-agent'] || '',
      updatedAt: new Date().toISOString(),
    };

    // Save token to Firestore
    await saveUserPushTokenToFirestore(authUser.uid, newSub, authUser.token);

    sendJsonResponse(res, 200, {
      success: true,
      message: 'Abonnement push enregistré avec succès.',
      userId: authUser.uid,
    });
  } catch (err: any) {
    console.error('[Subscribe API Error]:', err?.message || err);
    sendJsonResponse(res, 500, {
      success: false,
      error: 'SERVER_ERROR',
      message: err?.message || 'Erreur interne lors de la souscription push.',
    });
  }
}
